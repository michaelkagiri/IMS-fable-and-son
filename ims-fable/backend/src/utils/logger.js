import pino from 'pino';
import { config, isDevelopment } from '../config/index.js';

const transport = isDevelopment
  ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    }
  : undefined;

export const logger = pino({
  level: config.LOG_LEVEL,
  transport,
  base: {
    service: 'internet-mgmt-backend',
  },
});