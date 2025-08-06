import socks from 'socksv5';
import logger from './logger.js';

// Настройка сервера из .env файла
const {
    LISTEN_PORT, 
    LISTEN_HOST, 
    SOCKS_USERNAME, 
    SOCKS_PASSWORD, 
    ENABLE_IP_RESTRICTION, 
    ALLOWED_IPS,
    ENABLE_AUTHENTICATION,
    LOG_LEVEL,
    LOG_MAX_SIZE,
    LOG_RETENTION_DAYS,
    LOG_TO_CONSOLE
} = process.env;

const allowedIPs = ALLOWED_IPS ? ALLOWED_IPS.split(',') : [];

// Логирование настроено в отдельном модуле logger.js

// Создаём сервер SOCKS5
const server = socks.createServer((info, accept, deny) => {
    logger.info(`Connection attempt from: ${info.srcAddr}:${info.srcPort}`);

    if (ENABLE_IP_RESTRICTION === 'true') {
        if (!allowedIPs.includes(info.srcAddr)) {
            logger.ipAccess(info.srcAddr, false);
            return deny();
        }
        logger.ipAccess(info.srcAddr, true);
    }

    logger.connection(info);
    accept();
});

// Используем аутентификацию по логину и паролю, если она включена
if (ENABLE_AUTHENTICATION === 'true') {
    server.useAuth(socks.auth.UserPassword((user, password, cb) => {
        const isAuthorized = (user === SOCKS_USERNAME && password === SOCKS_PASSWORD);
        logger.auth(user, isAuthorized);
        cb(isAuthorized);
    }));
}

// Обработка ошибок
server.on('error', (err) => {
    logger.error(`Server error: ${err.message}`, { error: err.stack });
});

// Запуск сервера
server.listen(LISTEN_PORT, LISTEN_HOST, () => {
    logger.info(`SOCKS5 proxy listening on ${LISTEN_HOST}:${LISTEN_PORT}`, {
        port: LISTEN_PORT,
        host: LISTEN_HOST,
        auth_enabled: ENABLE_AUTHENTICATION === 'true',
        ip_restriction_enabled: ENABLE_IP_RESTRICTION === 'true'
    });
});

// Корректное завершение при получении сигналов
['SIGINT', 'SIGTERM'].forEach((sig) => {
    process.on(sig, () => {
        logger.info('Shutting down SOCKS5 proxy server...');
        server.close(() => {
            logger.info('Server closed successfully');
            process.exit();
        });
    });
});

// Обработка необработанных исключений и отклонений промисов
process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.stack });
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled rejection', { reason, promise });
});
