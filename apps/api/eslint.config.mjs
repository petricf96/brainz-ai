import nestjsConfig from "@brainz/eslint-config/nestjs";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nestjsConfig,
  {
    ignores: ["dist/**"],
  },
];
