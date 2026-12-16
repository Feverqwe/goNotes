const {defineConfig} = require('@rspack/cli') as typeof import('@rspack/cli');
const rspack = require('@rspack/core') as typeof import('@rspack/core');
const path = require('node:path') as typeof import('node:path');
const {createHash} = require('node:crypto') as typeof import('node:crypto');

module.exports = defineConfig({
  entry: {
    index: './src/index',
  },
  output: {
    filename: '[name]-[contenthash].js',
    chunkFilename: '[contenthash].chunk.js',
    path: path.resolve(__dirname, './dist'),
  },
  optimization: {
    splitChunks: {
      chunks: 'all',
      cacheGroups: {
        commons: {
          name: 'commons',
          chunks: 'initial',
          minChunks: 2,
        },
      },
    },
  },
  performance: {
    hints: false,
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: [
          {
            loader: 'builtin:swc-loader',
            options: {
              jsc: {
                parser: {
                  syntax: 'typescript',
                  tsx: true,
                },
                transform: {
                  react: {
                    runtime: 'automatic',
                  },
                },
              },
            },
          },
        ],
      },
      {
        test: /\.png$/,
        type: 'asset/resource',
      },
      {
        test: /\.(less|css)$/,
        use: [
          {
            loader: 'builtin:css-loader',
            options: {
              sourceMap: true,
            },
          },
          {
            loader: 'less-loader',
            options: {
              sourceMap: true,
            },
          },
        ],
      },
    ],
  },
  plugins: [
    new rspack.HtmlRspackPlugin({
      filename: 'index.html',
      template: './src/assets/index.html',
      chunks: ['index'],
      scriptLoading: 'blocking',
    }),
    {
      apply(compiler: import('@rspack/core').Compiler) {
        compiler.hooks.thisCompilation.tap('OfflineShell', (compilation) => {
          compilation.hooks.processAssets.tap(
            {name: 'OfflineShell', stage: rspack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE},
            () => {
              const worker = compilation.getAsset('sw.js')!.source.source().toString();
              const html = compilation.getAsset('index.html')!.source.source();
              const files = compilation.entrypoints
                .get('index')!
                .getFiles()
                .filter((name) => /\.(?:js|css)$/.test(name))
                .map((name) => '/' + name);
              const version = createHash('sha256')
                .update(worker)
                .update(html)
                .update(JSON.stringify(files))
                .digest('hex')
                .slice(0, 20);
              const shell = {version, urls: ['/', ...files]};
              compilation.updateAsset(
                'sw.js',
                new rspack.sources.RawSource(
                  'self.goNotesOfflineShell = ' + JSON.stringify(shell) + ';\n' + worker,
                ),
              );
            },
          );
        });
      },
    },

    new rspack.CopyRspackPlugin({
      patterns: [
        {from: './src/assets/icons', to: 'icons'},
        {from: './src/assets/manifest.json', to: 'manifest.json'},
        {from: './src/sw.js', to: 'sw.js', info: {minimized: true}},
        {from: './node_modules/monaco-editor/min/vs', to: 'monaco/vs', info: {minimized: true}},
        {from: './node_modules/monaco-editor/LICENSE', to: 'monaco/LICENSE'},
        {
          from: './node_modules/monaco-editor/ThirdPartyNotices.txt',
          to: 'monaco/ThirdPartyNotices.txt',
        },
      ],
    }),
  ],
  resolve: {
    extensions: ['.js', '.jsx', '.ts', '.tsx'],
  },
});
