#!/usr/bin/env node
// Standalone build for the generated WaspLine Reader repository.
//
// The monorepo produces the same bundle with scripts/build-obsidian.cjs; this
// copy exists so the source in this repository can be rebuilt without the rest
// of the monorepo.
const path = require("node:path");
const fs = require("node:fs");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const outfile = path.join(root, "main.js");

esbuild.buildSync({
  entryPoints: [path.join(root, "src", "main.js")],
  outfile,
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: ["es2020"],
  external: ["obsidian"],
  legalComments: "none",
  sourcemap: false,
  banner: {
    js:
      "/* WaspLine Reader " + manifest.version +
      " — Copyright (C) 2026 Plawan — GPL-3.0-only — built from the WaspLine monorepo. Do not edit directly. */"
  }
});

const bytes = fs.statSync(outfile).size;
console.log("Built main.js (" + (bytes / 1024).toFixed(1) + " KB)");
