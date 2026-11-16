const { connectDB, disconnectDB } = require('./connection');
const { ensureMiraiCloudData } = require('./ensureMiraiCloudData');
const logger = require('../config/logger');

const run = async () => {
  try {
    await connectDB();
    const result = await ensureMiraiCloudData();
    logger.info('Result: %o', result);
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    logger.error('Failed to run Mirai seed: %o', err);
    process.exit(1);
  }
};

run();
