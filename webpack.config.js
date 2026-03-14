const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

module.exports = {
  entry: {
    // React panel app
    panel: './src/panel/index.jsx',
    // Background service worker
    background: './src/background/service-worker.js',
    // Content script injected into pages
    content: './src/content/interceptor.js',
  },

  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    clean: true,
  },

  // Use source maps that don't rely on eval, so the
  // bundles are compatible with Chrome extension CSP.
  devtool: 'source-map',

  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: { chrome: '116' } }],
              ['@babel/preset-react', { runtime: 'automatic' }],
            ],
          },
        },
      },
      {
        test: /\.css$/,
        use: [MiniCssExtractPlugin.loader, 'css-loader', 'postcss-loader'],
      },
    ],
  },

  resolve: {
    extensions: ['.js', '.jsx'],
  },

  plugins: [
    new MiniCssExtractPlugin({ filename: '[name].css' }),

    // Generate the panel HTML that DevTools will iframe
    new HtmlWebpackPlugin({
      template: './src/panel/index.html',
      filename: 'panel.html',
      chunks: ['panel'],
    }),

    // Copy static files
    new CopyWebpackPlugin({
      patterns: [
        { from: 'manifest.json', to: '../manifest.json' },
        { from: 'src/devtools', to: '../src/devtools' },
        { from: 'src/icons',    to: '../src/icons' },
      ],
    }),
  ],
};
