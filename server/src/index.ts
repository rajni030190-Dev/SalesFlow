import app from './app';
import { env } from './config/env';
import { prisma } from './config/db';
import { logger } from './utils/logger';
import { Server } from 'http';
import { scheduleBackgroundJobs, stopBackgroundJobs } from './jobs/jobRunner';
import { maintenanceJobs } from './jobs/maintenanceJobs';

let server: Server | null = null;

async function bootstrap() {
  try {
    await prisma.$connect();
    logger.info('Database connection established successfully');

    server = app.listen(env.PORT, () => {
      logger.info(`SalesFlow API Server running at http://localhost:${env.PORT}`);
      logger.info(`Environment: ${env.NODE_ENV}`);
      logger.info(`API Documentation available at: http://localhost:${env.PORT}/api/v1/docs`);

      if (env.NODE_ENV !== 'test') {
        scheduleBackgroundJobs(maintenanceJobs);
      }
    });
  } catch (error) {
    logger.error('Fatal: Failed to start SalesFlow API Server', error);
    process.exit(1);
  }
}

// Graceful Shutdown Coordinator
async function gracefulShutdown(signal: string) {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);
  stopBackgroundJobs();

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed. Disconnecting database...');
      try {
        await prisma.$disconnect();
        logger.info('Database disconnected cleanly. Process exiting.');
        process.exit(0);
      } catch (err) {
        logger.error('Error during database disconnect:', err);
        process.exit(1);
      }
    });

    // Force exit if requests do not finish within 10 seconds
    setTimeout(() => {
      logger.error('Forcefully terminating server: 10s shutdown timeout exceeded.');
      process.exit(1);
    }, 10000);
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('uncaughtException', (error) => {
  logger.error('[CRITICAL] Uncaught Exception detected:', error);
  gracefulShutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error('[CRITICAL] Unhandled Promise Rejection detected:', reason);
});

bootstrap();
