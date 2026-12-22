import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('png');
Config.setCodec('h264');
Config.setCrf(16);
// Plage de couleurs limitée : un MP4 en plage complète (yuvj420p) s'affiche étiré dans Chrome, noirs bouchés.
Config.setPixelFormat('yuv420p');
Config.setConcurrency(2);
