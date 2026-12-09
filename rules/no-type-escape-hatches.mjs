import { truncate } from "./shared.mjs";

function isConstraint(node) {
  return node.parent?.type === "TSTypeParameter" && node.parent.constraint === node;
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      any: [
        "`any` turns off type checking for everything it touches, so the real type error moves somewhere you cannot see it.",
        "Root cause: the actual type of this value is not known or not modeled.",
        "Fix: write the real type by tracing where the value comes from; use a generic if it varies;",
        "or type it `unknown` and narrow it with a type guard or a schema parse (e.g. zod) at the boundary where it enters the app.",
        "Do not substitute `Function`, `object`, `{}`, `Record<string, any>`, or `as unknown as T`; those are the same escape hatch.",
      ].join(" "),
      doubleCast: [
        "`as unknown as {{type}}` forces a type that TypeScript says is incompatible with the value.",
        "Root cause: the value's type and the type you need disagree, so one of them is wrong.",
        "Fix whichever is wrong: correct the source type, add the missing field or conversion,",
        "or validate the data at the boundary and return the narrowed type.",
        "Do not use `any` or a type predicate that always returns true.",
      ].join(" "),
      neverCast: [
        "`as never` makes this value assignable to every type, so TypeScript stops checking it against the type that is actually required here.",
        "Root cause: the value's type and the type this position needs disagree, so one of them is wrong.",
        "Fix whichever is wrong: build a real value of the required type, correct the source type,",
        "or validate the data at the boundary and return the narrowed type.",
        "Do not use `any`, `as unknown as T`, or a type predicate that always returns true.",
      ].join(" "),
      looseType: [
        "`{{type}}` accepts almost any value and says nothing about its shape, so it hides the same errors `any` hides.",
        "Root cause: the actual type of this value is not known or not modeled.",
        "Fix: write the real type (a function signature, an interface, or `Record<string, unknown>` narrowed with a type guard);",
        "use `Record<string, never>` when you mean an object with no properties.",
        "A generic constraint such as `T extends object` is allowed.",
      ].join(" "),
      nonNull: [
        "Non-null assertion on `{{expression}}` claims it can never be null or undefined without proving it, so a missing value becomes a runtime crash far from its cause.",
        "Root cause: the code does not handle the case where this value is absent.",
        "Fix: handle it. Return early or throw a specific, descriptive error when it is missing; give it a real default;",
        "or, if it truly can never be missing, fix the upstream type so it is not optional.",
        "Do not replace this with `as {{suggestion}}` or another cast.",
      ].join(" "),
    },
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    return {
      TSAnyKeyword(node) {
        context.report({ node, messageId: "any" });
      },
      TSAsExpression(node) {
        if (node.typeAnnotation.type === "TSNeverKeyword") {
          context.report({ node, messageId: "neverCast" });
          return;
        }
        const inner = node.expression;
        if (inner.type === "TSAsExpression" && inner.typeAnnotation.type === "TSUnknownKeyword") {
          context.report({ node, messageId: "doubleCast", data: { type: truncate(sourceCode.getText(node.typeAnnotation), 60) } });
        }
      },
      TSTypeAssertion(node) {
        if (node.typeAnnotation.type === "TSNeverKeyword") {
          context.report({ node, messageId: "neverCast" });
        }
      },
      TSObjectKeyword(node) {
        if (isConstraint(node)) return;
        context.report({ node, messageId: "looseType", data: { type: "object" } });
      },
      TSTypeLiteral(node) {
        if (node.members.length > 0 || isConstraint(node)) return;
        context.report({ node, messageId: "looseType", data: { type: "{}" } });
      },
      TSTypeReference(node) {
        if (node.typeName.type !== "Identifier" || node.typeName.name !== "Function") return;
        context.report({ node, messageId: "looseType", data: { type: "Function" } });
      },
      TSNonNullExpression(node) {
        context.report({
          node,
          messageId: "nonNull",
          data: { expression: truncate(sourceCode.getText(node.expression), 60), suggestion: "SomeType" },
        });
      },
    };
  },
};
