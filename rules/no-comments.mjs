import { truncate } from "./shared.mjs";

const DIRECTIVE =
  /^\s*(?:eslint(?:-disable|-enable)?(?:-next-line|-line)?|globals?|exported|@ts-(?:ignore|expect-error|nocheck|check)|prettier-ignore|(?:istanbul|c8|v8)\s+ignore)\b/;

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      comment: [
        'Comment found: "{{text}}". Comments are banned in this repo because they drift out of sync with the code they describe.',
        "Root cause: the code does not explain itself. Fix the code, then delete the comment:",
        "rename the identifier so its name says what the comment says;",
        "extract the commented block into a function whose name is the comment;",
        "replace a magic value with a named constant;",
        "or encode the rule in a type.",
        "Commented-out code: delete it, git has the history.",
        "TODO/FIXME: do the work now, or stop and tell the user what is left.",
        "Do not move this text into a string, a log message, a variable named like a sentence, or a markdown file.",
      ].join(" "),
      directive: [
        'Suppression directive found: "{{text}}". Inline directives are disabled in this repo and have no effect.',
        "Root cause: there is a real lint or type error underneath, and suppressing it hides the problem instead of fixing it.",
        "Delete this directive, run lint and tsc, and fix the error it was hiding:",
        "correct the type, narrow it with a type guard, or change the code that triggers the rule.",
        "If you believe the rule or the type checker is wrong here, stop and ask the user.",
        "Do not replace this with `any`, `as unknown as T`, or a non-null assertion; those are checked too.",
      ].join(" "),
    },
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === "Shebang") continue;
          const messageId = DIRECTIVE.test(comment.value.replace(/^\*+/, "")) ? "directive" : "comment";
          context.report({ loc: comment.loc, messageId, data: { text: truncate(comment.value) } });
        }
      },
    };
  },
};
