'use strict';
const pino = require('pino');
const { isProd } = require('./config');

const logger = pino(
  isProd
    ? { level: process.env.LOG_LEVEL || 'info' }
    : { level: process.env.LOG_LEVEL || 'debug', transport: { target: 'pino/file', options: { destination: 1 } } }
);

module.exports = logger;
