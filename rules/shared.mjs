import path from "node:path";

const SOURCE_EXTENSION = /\.(?:[cm]?[jt]sx?)$/;

export const DEFAULT_PATHS = {
  featuresDir: "src/features",
  appDir: "src/app",
  sharedDirs: ["src/lib"],
  aliases: { "@/": "src/" },
};

export const optionsSchema = [{ type: "object" }];

export function withDefaults(options) {
  return { ...DEFAULT_PATHS, ...(options ?? {}) };
}

const toPosix = (p) => p.split(path.sep).join("/");

export function relativeToRoot(filename, cwd) {
  return toPosix(path.relative(cwd, filename));
}

export function resolveSource(source, filename, cwd, aliases) {
  if (source.startsWith(".")) {
    const absolute = path.resolve(path.dirname(filename), source);
    return relativeToRoot(absolute, cwd).replace(SOURCE_EXTENSION, "");
  }
  for (const [prefix, target] of Object.entries(aliases)) {
    if (source.startsWith(prefix)) {
      return toPosix(path.posix.normalize(target + source.slice(prefix.length))).replace(SOURCE_EXTENSION, "");
    }
  }
  return null;
}

export function toAliasForms(resolved, aliases) {
  if (!resolved) return [];
  return Object.entries(aliases)
    .filter(([, target]) => resolved.startsWith(target))
    .map(([prefix, target]) => prefix + resolved.slice(target.length));
}

export function isWithin(file, dir) {
  const trimmed = dir.replace(/\/$/, "");
  return file === trimmed || file.startsWith(`${trimmed}/`);
}

export function featureOf(file, featuresDir) {
  const prefix = `${featuresDir.replace(/\/$/, "")}/`;
  if (!file.startsWith(prefix)) return null;
  const [name, ...rest] = file.slice(prefix.length).split("/");
  return { name, rest };
}

export function isPublicEntry(feature) {
  return feature.rest.length === 0 || (feature.rest.length === 1 && feature.rest[0] === "index");
}

function staticString(node) {
  if (!node) return null;
  if (node.type === "Literal" && typeof node.value === "string") return node;
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) {
    return { ...node, value: node.quasis[0].value.cooked };
  }
  return null;
}

export function importVisitors(onSource) {
  const visit = (sourceNode) => {
    const literal = staticString(sourceNode);
    if (literal) onSource(literal.value, sourceNode);
  };
  return {
    ImportDeclaration: (node) => visit(node.source),
    ExportNamedDeclaration: (node) => visit(node.source),
    ExportAllDeclaration: (node) => visit(node.source),
    ImportExpression: (node) => visit(node.source),
    CallExpression(node) {
      if (node.callee.type === "Identifier" && node.callee.name === "require") visit(node.arguments[0]);
    },
    TSImportEqualsDeclaration(node) {
      if (node.moduleReference.type === "TSExternalModuleReference") visit(node.moduleReference.expression);
    },
  };
}

export function truncate(text, max = 80) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
