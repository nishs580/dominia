/**
 * Loads app source (ES modules and JSX) in plain-node jest, so a test can
 * mount a real screen. Files are transformed with Babel; `stubs` replaces
 * modules by request string or by path relative to the app root. React
 * Navigation's core is loaded for real, so focus and stack behaviour are the
 * installed version's own.
 */

const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const ROOT = path.resolve(__dirname, '../../..');

// Each file is transformed once; every loader still gets fresh modules.
const compiled = new Map();

function compile(file) {
  if (!compiled.has(file)) {
    const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
      filename: file,
      babelrc: false,
      configFile: false,
      compact: false,
      presets: [require.resolve('@babel/preset-react')],
      plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
    });
    // eslint-disable-next-line no-new-func
    compiled.set(file, new Function('require', 'module', 'exports', code));
  }
  return compiled.get(file);
}

function createLoader(stubs) {
  const cache = new Map();

  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    if (/\.(png|jpe?g|webp)$/.test(file)) {
      mod.exports = file;
      return mod.exports;
    }
    if (file.endsWith('.json')) {
      mod.exports = JSON.parse(fs.readFileSync(file, 'utf8'));
      return mod.exports;
    }
    compile(file)(requireFrom(file), mod, mod.exports);
    return mod.exports;
  }

  function requireFrom(from) {
    return (request) => {
      if (request in stubs) return stubs[request];
      if (request.startsWith('.')) {
        const base = path.resolve(path.dirname(from), request);
        const key = path.relative(ROOT, base).split(path.sep).join('/');
        if (key in stubs) return stubs[key];
        const file = [base, `${base}.js`, path.join(base, 'index.js')]
          .find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
        if (!file) throw new Error(`Cannot find ${request} from ${from}`);
        return load(file);
      }
      if (request.startsWith('@react-navigation/')) {
        const dir = path.join(ROOT, 'node_modules', request);
        return load(path.join(dir, 'lib/module/index.js'));
      }
      // eslint-disable-next-line global-require, import/no-dynamic-require
      return require(request);
    };
  }

  return (relative) => load(path.join(ROOT, relative));
}

module.exports = { createLoader };
