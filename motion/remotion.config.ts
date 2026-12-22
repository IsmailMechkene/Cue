import path from 'node:path';
import { Config } from '@remotion/cli/config';

// The demo imports Cue's real components from ../src. Point every `react` import (theirs, and
// lucide-react's in the root node_modules) at this package's copy, so there is one React.
Config.overrideWebpackConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: {
      ...(config.resolve?.alias as Record<string, string> | undefined),
      react: path.resolve(process.cwd(), 'node_modules/react'),
      'react-dom': path.resolve(process.cwd(), 'node_modules/react-dom'),
    },
  },
}));

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
