import path from "node:path";
import { describe, it } from "node:test";
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import bannedImports from "./rules/banned-imports.mjs";
import featureBoundaries from "./rules/feature-boundaries.mjs";
import noComments from "./rules/no-comments.mjs";
import noTypeEscapeHatches from "./rules/no-type-escape-hatches.mjs";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
  linterOptions: { noInlineConfig: true },
});

const at = (file) => path.join(process.cwd(), file);
const BILLING = at("src/features/billing/components/Invoice.tsx");
const CLAIMS_INDEX = at("src/features/claims/index.ts");
const ROUTE = at("src/app/billing/page.tsx");
const SHARED = at("src/lib/format.ts");

tester.run("no-comments", noComments, {
  valid: [
    { code: "const x = 1;" },
    { code: "#!/usr/bin/env node\nconst x = 1;" },
    { code: "// @vitest-environment jsdom\nconst x = 1;" },
    { code: "/** @vitest-environment jsdom */\nconst x = 1;" },
    { code: '/// <reference types="node" />\nconst x = 1;' },
    { code: "const m = import(/* @vite-ignore */ name);" },
    { code: 'const m = import(/* webpackChunkName: "a" */ "./a");' },
    { code: "const y = /* @__PURE__ */ f();" },
    { code: '// @ts-types="./vendor/lib.d.ts"\nimport { a } from "./vendor/lib.mjs";\nexport const b = a;' },
    { code: '// @deno-types="./vendor/lib.d.ts"\nimport { a } from "./vendor/lib.mjs";\nexport const b = a;' },
    { code: '// @ts-self-types="./lib.d.ts"\nexport const b = 1;' },
    { code: "// BEGIN REGION A\nconst x = 1;\n// END REGION A", options: [{ allow: ["^(BEGIN|END) REGION A$"] }] },
  ],
  invalid: [
    { code: "// fetch the user first\nconst x = 1;", errors: [{ messageId: "comment" }] },
    { code: "/** Docs */\nfunction f() {}", errors: [{ messageId: "comment" }] },
    { code: "const a = <div>{/* hidden */}</div>;", errors: [{ messageId: "comment" }] },
    { code: "// const old = 2;\nconst x = 1;", errors: [{ messageId: "comment" }] },
    { code: "// eslint-disable-next-line\nconst x = 1;", errors: [{ message: /noInlineConfig/ }, { messageId: "directive" }] },
    { code: "/* eslint-disable */\nconst x = 1;", errors: [{ message: /noInlineConfig/ }, { messageId: "directive" }] },
    { code: "// @ts-expect-error\nconst x: number = 'a';", errors: [{ messageId: "directive" }] },
    { code: "// @ts-ignore\nconst x = 1;", errors: [{ messageId: "directive" }] },
    { code: "// deno-lint-ignore no-explicit-any\nconst x = 1;", errors: [{ messageId: "directive" }] },
    { code: "// BEGIN REGION B\nconst x = 1;", options: [{ allow: ["^(BEGIN|END) REGION A$"] }], errors: [{ messageId: "comment" }] },
    { code: "// see @vitest-environment docs\nconst x = 1;", errors: [{ messageId: "comment" }] },
    { code: "// @ts-types are resolved by Deno\nconst x = 1;", errors: [{ messageId: "comment" }] },
  ],
});

tester.run("feature-boundaries", featureBoundaries, {
  valid: [
    { filename: BILLING, code: "import { parse } from '@/features/claims';" },
    { filename: BILLING, code: "import { parse } from '@/features/claims/index';" },
    { filename: BILLING, code: "import { useInvoice } from '../hooks/useInvoice';" },
    { filename: BILLING, code: "import { money } from '@/lib/format';" },
    { filename: ROUTE, code: "import { Invoice } from '@/features/billing';" },
    { filename: CLAIMS_INDEX, code: "export { parse } from './lib/parse';" },
    { filename: BILLING, code: "import React from 'react';" },
    { filename: BILLING, code: "import { parse } from '@/features/claims/lib/parse';", options: [{ publicEntry: false }] },
    { filename: BILLING, code: "import { Invoice } from '@/features/billing';", options: [{ publicEntry: false }] },
  ],
  invalid: [
    { filename: BILLING, code: "import { parse } from '@/features/claims/lib/parse';", errors: [{ messageId: "deepImport" }] },
    { filename: BILLING, code: "import { parse } from '../../claims/lib/parse';", errors: [{ messageId: "deepImport" }] },
    { filename: BILLING, code: "export * from '@/features/claims/lib/parse';", errors: [{ messageId: "deepImport" }] },
    { filename: BILLING, code: "const m = await import('@/features/claims/lib/parse');", errors: [{ messageId: "deepImport" }] },
    { filename: BILLING, code: "const m = require(`@/features/claims/lib/parse`);", errors: [{ messageId: "deepImport" }] },
    { filename: ROUTE, code: "import { X } from '@/features/billing/components/Invoice';", errors: [{ messageId: "deepImport" }] },
    { filename: BILLING, code: "import { Invoice } from '@/features/billing';", errors: [{ messageId: "selfEntry" }] },
    { filename: BILLING, code: "import { Invoice } from '..';", errors: [{ messageId: "selfEntry" }] },
    { filename: BILLING, code: "import { meta } from '@/app/billing/page';", errors: [{ messageId: "featureImportsApp" }] },
    { filename: SHARED, code: "import { parse } from '@/features/claims';", errors: [{ messageId: "sharedImportsFeature" }] },
    { filename: SHARED, code: "import { parse } from '@/features/claims/lib/parse';", options: [{ publicEntry: false }], errors: [{ messageId: "sharedImportsFeature" }] },
    { filename: BILLING, code: "import { meta } from '@/app/billing/page';", options: [{ publicEntry: false }], errors: [{ messageId: "featureImportsApp" }] },
  ],
});

const bans = [
  { name: "moment", reason: "Large and mutable.", use: "date-fns" },
  { name: "@/lib/legacy-api", reason: "Being removed.", use: "@/lib/api" },
  {
    name: "@supabase/supabase-js",
    reason: "Client code must use the shared browser client.",
    use: "createBrowserClient from @/lib/supabase/client",
    clientOnly: true,
    allowIn: ["src/lib/supabase"],
  },
];
const opts = [{ bans }];

tester.run("banned-imports", bannedImports, {
  valid: [
    { filename: BILLING, code: "import { format } from 'date-fns';", options: opts },
    { filename: BILLING, code: "import x from 'moment-timezone-free';", options: opts },
    { filename: BILLING, code: "import { createClient } from '@supabase/supabase-js';", options: opts },
    { filename: at("src/lib/supabase/client.ts"), code: "'use client';\nimport { createClient } from '@supabase/supabase-js';", options: opts },
  ],
  invalid: [
    { filename: BILLING, code: "import moment from 'moment';", options: opts, errors: [{ messageId: "banned" }] },
    { filename: BILLING, code: "import tz from 'moment/locale/fr';", options: opts, errors: [{ messageId: "banned" }] },
    { filename: BILLING, code: "const m = require('moment');", options: opts, errors: [{ messageId: "banned" }] },
    { filename: BILLING, code: "export { default } from 'moment';", options: opts, errors: [{ messageId: "banned" }] },
    { filename: BILLING, code: "import { get } from '../../../lib/legacy-api';", options: opts, errors: [{ messageId: "banned" }] },
    {
      filename: BILLING,
      code: "'use client';\nimport { createClient } from '@supabase/supabase-js';",
      options: opts,
      errors: [{ messageId: "banned" }],
    },
  ],
});

tester.run("no-type-escape-hatches", noTypeEscapeHatches, {
  valid: [
    { code: "const x: unknown = 1;" },
    { code: "const x = y as string;" },
    { code: "const x = y ?? 'default';" },
    { code: "function f<T extends object>(a: T) { return a; }" },
    { code: "function f(a: Record<string, never>) { return a; }" },
    { code: "function f(a: never): never { throw new Error(String(a)); }" },
    { code: "const f: () => void = () => {};" },
  ],
  invalid: [
    { code: "const x: any = 1;", errors: [{ messageId: "any" }] },
    { code: "const x = y as any;", errors: [{ messageId: "any" }] },
    { code: "function f(a: Record<string, any>) {}", errors: [{ messageId: "any" }] },
    { code: "const x = y as unknown as Patient;", errors: [{ messageId: "doubleCast" }] },
    { code: "const n = user!.name;", errors: [{ messageId: "nonNull" }] },
    { code: "handler(request as never);", errors: [{ messageId: "neverCast" }] },
    {
      code: "const x = <never>y;",
      languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: false } } },
      errors: [{ messageId: "neverCast" }],
    },
    { code: "const x = y as unknown as never;", errors: [{ messageId: "neverCast" }] },
    { code: "function f(cb: Function) {}", errors: [{ messageId: "looseType" }] },
    { code: "function f(a: object) {}", errors: [{ messageId: "looseType" }] },
    { code: "function f(a: {}) {}", errors: [{ messageId: "looseType" }] },
    { code: "const x = y as object;", errors: [{ messageId: "looseType" }] },
  ],
});
