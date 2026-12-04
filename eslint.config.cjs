"use strict";

// This package's ESLint config: the shared preset (with browser globals) and the
// md-code plugins.

const { next } = require("@md-code/config/eslint");
const entities = require("@md-code/entities-uniqueness").plugin;
const components = require("@md-code/component-uniqueness").plugin;
const utils = require("@md-code/utils-uniqueness").plugin;

module.exports = [
	{ ignores: ["**/node_modules/**", "**/dist/**", "**/reports/**"] },
	...next,
	{
		plugins: {
			"md-code-entities": entities,
			"md-code-components": components,
			"md-code-utils": utils,
		},
		rules: {
			"md-code-entities/entities-uniqueness": "error",
			"md-code-components/component-uniqueness": "error",
			"md-code-utils/utils-uniqueness": "error",
		},
	},
];
