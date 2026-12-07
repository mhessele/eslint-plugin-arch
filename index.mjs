import tsParser from "@typescript-eslint/parser";
import bannedImports from "./rules/banned-imports.mjs";
import featureBoundaries from "./rules/feature-boundaries.mjs";
import noComments from "./rules/no-comments.mjs";
import noTypeEscapeHatches from "./rules/no-type-escape-hatches.mjs";
import { DEFAULT_PATHS } from "./rules/shared.mjs";

const plugin = {
  meta: { name: "eslint-plugin-arch", version: "1.0.1" },
  rules: {
    "banned-imports": bannedImports,
    "feature-boundaries": featureBoundaries,
    "no-comments": noComments,
    "no-type-escape-hatches": noTypeEscapeHatches,
  },
};

const DEFAULT_FILES = ["src/**/*.{ts,tsx,js,jsx,mjs,cjs}"];

export function createConfig(options = {}) {
  const {
    files = DEFAULT_FILES,
    ignores,
    bans = [],
    level = "error",
    allowComments = [],
    noComments = true,
    featureBoundaries = true,
    bannedImports = true,
    typeEscapeHatches = true,
    ...pathOverrides
  } = options;
  const paths = { ...DEFAULT_PATHS, ...pathOverrides };
  const on = (enabled, value) => (enabled ? value : "off");
  return [
    {
      files,
      ...(ignores ? { ignores } : {}),
      languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
      linterOptions: { noInlineConfig: true },
      plugins: { arch: plugin },
      rules: {
        "arch/no-comments": on(noComments, [level, { allow: allowComments }]),
        "arch/feature-boundaries": on(featureBoundaries, [level, paths]),
        "arch/banned-imports": on(bannedImports, [level, { bans, aliases: paths.aliases }]),
        "arch/no-type-escape-hatches": on(typeEscapeHatches, level),
      },
    },
  ];
}

export default plugin;
