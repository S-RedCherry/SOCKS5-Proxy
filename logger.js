import winston from 'winston';
import 'winston-daily-rotate-file';
import fs from 'fs';
import path from 'path';

// Создаем директорию для логов, если она не существует
const logDir = 'logs';
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir);
}

// Настройка форматирования логов
const { combine, timestamp, printf, colorize } = winston.format;

const logFormat = printf(({ level, message, timestamp, ...metadata }) => {
    let metaStr = Object.keys(metadata).length ? JSON.stringify(metadata, null, 2) : '';
    return `[${timestamp}] [${level.toUpperCase()}]: ${message} ${metaStr}`;
});

// Получаем настройки логирования из .env
const LOG_LEVEL = process.env.LOG_LEVEL || 'info';
const LOG_MAX_SIZE = process.env.LOG_MAX_SIZE || '20';
const LOG_RETENTION_DAYS = process.env.LOG_RETENTION_DAYS || '14';
const LOG_TO_CONSOLE = process.env.LOG_TO_CONSOLE !== 'false';

// Создаем транспорты для логов
const fileRotateTransport = new winston.transports.DailyRotateFile({
    filename: path.join(logDir, 'socks5-proxy-%DATE%.log'),
    datePattern: 'YYYY-MM-DD',
    maxSize: `${LOG_MAX_SIZE}m`,
    maxFiles: `${LOG_RETENTION_DAYS}d`,
    level: LOG_LEVEL
});

const errorFileRotateTransport = new winston.transports.DailyRotateFile({
    filename: path.join(logDir, 'socks5-proxy-error-%DATE%.log'),
    datePattern: 'YYYY-MM-DD',
    maxSize: `${LOG_MAX_SIZE}m`,
    maxFiles: `${LOG_RETENTION_DAYS}d`,
    level: 'error'
});

// Создаем транспорт для консоли, если он включен
const transports = [fileRotateTransport, errorFileRotateTransport];

if (LOG_TO_CONSOLE) {
    transports.push(new winston.transports.Console({
        format: combine(
            colorize(),
            timestamp(),
            logFormat
        ),
        level: LOG_LEVEL
    }));
}

// Создаем логгер
const logger = winston.createLogger({
    level: LOG_LEVEL,
    format: combine(
        timestamp(),
        logFormat
    ),
    transports,
    exitOnError: false
});

// Добавляем метод для логирования соединений
logger.connection = (info) => {
    logger.info(`Connection: ${info.srcAddr}:${info.srcPort} -> ${info.dstAddr}:${info.dstPort}`, {
        type: 'connection',
        source: { ip: info.srcAddr, port: info.srcPort },
        destination: { ip: info.dstAddr, port: info.dstPort },
        protocol: 'socks5'
    });
};

// Добавляем метод для логирования аутентификации
logger.auth = (user, success) => {
    const level = success ? 'info' : 'warn';
    const message = success ? `Authorized: ${user}` : `Unauthorized: ${user}`;
    
    logger.log(level, message, {
        type: 'authentication',
        user,
        success
    });
};

// Добавляем метод для логирования доступа по IP
logger.ipAccess = (ip, allowed) => {
    const level = allowed ? 'info' : 'warn';
    const message = allowed ? `Access granted for IP: ${ip}` : `Access denied for IP: ${ip}`;
    
    logger.log(level, message, {
        type: 'ip_access',
        ip,
        allowed
    });
};

export default logger;