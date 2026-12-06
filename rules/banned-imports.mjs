import {
  DEFAULT_PATHS,
  importVisitors,
  isWithin,
  optionsSchema,
  relativeToRoot,
  resolveSource,
  toAliasForms,
} from "./shared.mjs";

const matches = (candidate, name) => candidate === name || candidate.startsWith(`${name}/`);

function isClientComponent(program) {
  return program.body.some((statement) => statement.directive === "use client");
}

export default {
  meta: {
    type: "problem",
    schema: optionsSchema,
    messages: {
      banned: [
        "`{{source}}` is banned{{scope}}.",
        "Why: {{reason}}",
        "Use instead: {{use}}",
        "Root cause: this code was written against `{{name}}`. Rewrite it to use the replacement.",
        "Do not wrap `{{name}}` in a re-export, load it through require() or dynamic import(), or reach it through a relative or aliased path; all of those are checked.",
        "If the replacement genuinely cannot do what is needed, stop and ask the user instead of working around the ban.",
      ].join(" "),
    },
  },
  create(context) {
    const { bans = [], aliases = DEFAULT_PATHS.aliases } = context.options[0] ?? {};
    const cwd = context.cwd ?? context.getCwd();
    const filename = context.filename ?? context.getFilename();
    const importer = relativeToRoot(filename, cwd);
    let isClient = false;

    const visitors = importVisitors((source, node) => {
      const resolved = resolveSource(source, filename, cwd, aliases);
      const candidates = [source, ...toAliasForms(resolved, aliases)];
      for (const ban of bans) {
        if (ban.clientOnly && !isClient) continue;
        if ((ban.allowIn ?? []).some((dir) => isWithin(importer, dir))) continue;
        if (!candidates.some((candidate) => matches(candidate, ban.name))) continue;
        context.report({
          node,
          messageId: "banned",
          data: {
            source,
            name: ban.name,
            reason: ban.reason,
            use: ban.use,
            scope: ban.clientOnly ? ' in client components ("use client" files)' : " in this repo",
          },
        });
        return;
      }
    });

    return {
      Program(program) {
        isClient = isClientComponent(program);
      },
      ...visitors,
    };
  },
};
