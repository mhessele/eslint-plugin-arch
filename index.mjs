import tsParser from "@typescript-eslint/parser";
import bannedImports from "./rules/banned-imports.mjs";
import featureBoundaries from "./rules/feature-boundaries.mjs";
import noComments from "./rules/no-comments.mjs";
import noTypeEscapeHatches from "./rules/no-type-escape-hatches.mjs";
import { DEFAULT_PATHS } from "./rules/shared.mjs";

const plugin = {
  meta: { name: "eslint-plugin-arch", version: "1.0.0" },
  rules: {
    "banned-imports": bannedImports,
    "feature-boundaries": featureBoundaries,
    "no-comments": noComments,
    "no-type-escape-hatches": noTypeEscapeHatches,
  },
};

const DEFAULT_FILES = ["src/**/*.{ts,tsx,js,jsx,mjs,cjs}"];

export function createConfig(options = {}) {
  const { files = DEFAULT_FILES, bans = [], level = "error", typeEscapeHatches = true, ...pathOverrides } = options;
  const paths = { ...DEFAULT_PATHS, ...pathOverrides };
  return [
    {
      files,
      languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
      linterOptions: { noInlineConfig: true },
      plugins: { arch: plugin },
      rules: {
        "arch/no-comments": level,
        "arch/feature-boundaries": [level, paths],
        "arch/banned-imports": [level, { bans, aliases: paths.aliases }],
        "arch/no-type-escape-hatches": typeEscapeHatches ? level : "off",
      },
    },
  ];
}

export default plugin;
