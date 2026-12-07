import {
  featureOf,
  importVisitors,
  isPublicEntry,
  isWithin,
  optionsSchema,
  relativeToRoot,
  resolveSource,
  withDefaults,
} from "./shared.mjs";

const NO_WORKAROUNDS =
  "Do not copy the code, re-export it through an intermediate file, or switch between relative and alias paths to get past this check; all of those resolve to the same file and are checked.";

export default {
  meta: {
    type: "problem",
    schema: optionsSchema,
    messages: {
      deepImport: [
        "`{{source}}` reaches into the internals of feature `{{feature}}`. Other code may only use a feature through its public entry, {{entry}}.",
        "Root cause: `{{importer}}` depends on an implementation detail of `{{feature}}`, so refactoring `{{feature}}` will silently break this file.",
        "Fix, in this order of preference:",
        "(1) if this is part of what `{{feature}}` offers to the rest of the app, export it from {{entry}} and import it from the feature root;",
        "(2) if several features need it and it is not specific to `{{feature}}`, move it to {{shared}} and import it from there;",
        "(3) if `{{importer}}` itself really belongs to `{{feature}}`, move this file into that feature.",
        NO_WORKAROUNDS,
      ].join(" "),
      selfEntry: [
        "This file belongs to feature `{{feature}}` and imports the feature's own public entry (`{{source}}`).",
        "Root cause: that creates a circular import (index.ts imports this file, this file imports index.ts), which shows up at runtime as undefined exports.",
        "Fix: import the specific module that defines what you need, with a relative path inside the feature.",
        "Do not reorder imports or add a lazy require() to dodge the cycle.",
      ].join(" "),
      featureImportsApp: [
        "Feature `{{feature}}` imports from the app layer (`{{source}}`). Dependencies point one way: {{app}} imports features, features never import {{app}}.",
        "Root cause: logic this feature needs is living in a route or layout file.",
        "Fix: move that logic into `{{feature}}` (or into {{shared}} if other features need it too) and have the route import it from there.",
        NO_WORKAROUNDS,
      ].join(" "),
      sharedImportsFeature: [
        "Shared module `{{importer}}` imports from feature `{{feature}}` (`{{source}}`). Shared code must not depend on any feature, or every feature ends up depending on `{{feature}}`.",
        "Root cause: either this shared module contains logic that belongs to `{{feature}}`, or the code it imports is not really specific to `{{feature}}`.",
        "Fix: move the feature-specific part of this module into `{{feature}}`, or move the imported code into {{shared}}.",
        "Do not pass it in through a global, a registry, or dependency injection set up just to avoid this import.",
      ].join(" "),
    },
  },
  create(context) {
    const options = withDefaults(context.options[0]);
    const cwd = context.cwd ?? context.getCwd();
    const filename = context.filename ?? context.getFilename();
    const importer = relativeToRoot(filename, cwd);
    const from = featureOf(importer, options.featuresDir);
    const inShared = options.sharedDirs.some((dir) => isWithin(importer, dir));
    const shared = options.sharedDirs.join(" or ");

    return importVisitors((source, node) => {
      const target = resolveSource(source, filename, cwd, options.aliases);
      if (!target) return;
      const to = featureOf(target, options.featuresDir);
      const data = {
        source,
        importer,
        shared,
        app: options.appDir,
        feature: to?.name ?? from?.name,
        entry: to ? `${options.featuresDir}/${to.name}/index.ts` : "",
      };

      if (to && inShared) {
        context.report({ node, messageId: "sharedImportsFeature", data });
      } else if (to && from && to.name === from.name) {
        if (options.publicEntry !== false && isPublicEntry(to)) context.report({ node, messageId: "selfEntry", data });
      } else if (to && options.publicEntry !== false && !isPublicEntry(to)) {
        context.report({ node, messageId: "deepImport", data });
      }

      if (from && isWithin(target, options.appDir)) {
        context.report({ node, messageId: "featureImportsApp", data: { ...data, feature: from.name } });
      }
    });
  },
};
