const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..'); // farm360_android/ (contains data/ and db/)

const config = getDefaultConfig(projectRoot);

// The shared `data/` (repositories) and `db/` (schema + migrations) folders live next to `app/`.
config.watchFolders = [...(config.watchFolders ?? []), path.join(workspaceRoot, 'data'), path.join(workspaceRoot, 'db')];
config.resolver.nodeModulesPaths = [path.join(projectRoot, 'node_modules')];

module.exports = config;
