const {defineConfig} = require('@rspack/cli') as typeof import('@rspack/cli');
const rspack = require('@rspack/core') as typeof import('@rspack/core');
const path = require('node:path') as typeof import('node:path');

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
    new rspack.CopyRspackPlugin({
      patterns: [
        {from: './src/assets/icons', to: 'icons'},
        {from: './src/assets/manifest.json', to: 'manifest.json'},
        {from: './src/sw.js', to: 'sw.js'},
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
