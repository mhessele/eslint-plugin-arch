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
  valid: [{ code: "const x = 1;" }, { code: "#!/usr/bin/env node\nconst x = 1;" }],
  invalid: [
    { code: "// fetch the user first\nconst x = 1;", errors: [{ messageId: "comment" }] },
    { code: "/** Docs */\nfunction f() {}", errors: [{ messageId: "comment" }] },
    { code: "const a = <div>{/* hidden */}</div>;", errors: [{ messageId: "comment" }] },
    { code: "// const old = 2;\nconst x = 1;", errors: [{ messageId: "comment" }] },
    { code: "// eslint-disable-next-line\nconst x = 1;", errors: [{ message: /noInlineConfig/ }, { messageId: "directive" }] },
    { code: "/* eslint-disable */\nconst x = 1;", errors: [{ message: /noInlineConfig/ }, { messageId: "directive" }] },
    { code: "// @ts-expect-error\nconst x: number = 'a';", errors: [{ messageId: "directive" }] },
    { code: "// @ts-ignore\nconst x = 1;", errors: [{ messageId: "directive" }] },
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
  ],
  invalid: [
    { code: "const x: any = 1;", errors: [{ messageId: "any" }] },
    { code: "const x = y as any;", errors: [{ messageId: "any" }] },
    { code: "function f(a: Record<string, any>) {}", errors: [{ messageId: "any" }] },
    { code: "const x = y as unknown as Patient;", errors: [{ messageId: "doubleCast" }] },
    { code: "const n = user!.name;", errors: [{ messageId: "nonNull" }] },
  ],
});
