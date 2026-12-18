module.exports = req => req.originalUrl.split('?')[0].replace(/(\/reset-password\/).*/i, '$1[redacted]');
