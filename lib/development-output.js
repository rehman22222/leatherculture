'use strict';
const fs = require('node:fs');
const path = require('node:path');

const project = path.resolve(__dirname, '..');
function storefrontOutput() {
  return process.env.LC_BUILD_ROOT ? path.join(path.resolve(process.env.LC_BUILD_ROOT), 'storefront', 'dist') : path.join(project, 'dist');
}

async function prepareStorefrontOutput() {
  const output = storefrontOutput();
  if (!process.env.LC_BUILD_ROOT) {
    if (path.dirname(output) !== project || path.basename(output) !== 'dist') throw new Error('Invalid default output path');
  } else {
    const buildRoot = path.resolve(process.env.LC_BUILD_ROOT);
    const parent = path.join(buildRoot, 'storefront');
    await fs.promises.mkdir(parent, { recursive: true });
    const realParent = await fs.promises.realpath(parent);
    if (realParent.toLowerCase() !== parent.toLowerCase()) throw new Error('Build output parent must not be a symlink or junction');
    try {
      const stat = await fs.promises.lstat(output);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Build output must be a regular directory');
      const marker = await fs.promises.readFile(path.join(output, '.leatherculture-generated-build'), 'utf8');
      if (marker !== `${project}\n`) throw new Error('Build output ownership marker does not match this project');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (fs.existsSync(output)) throw new Error('Refusing to remove an existing unmarked build directory');
    }
  }
  await fs.promises.rm(output, { recursive: true, force: true });
  await fs.promises.mkdir(output, { recursive: true });
  if (process.env.LC_BUILD_ROOT) await fs.promises.writeFile(path.join(output, '.leatherculture-generated-build'), `${project}\n`);
  return output;
}

module.exports = { storefrontOutput, prepareStorefrontOutput };
