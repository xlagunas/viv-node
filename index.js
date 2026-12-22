const { createServer } = require('./server');

const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim()).filter(Boolean);
const { app, io } = createServer({ corsOrigins });

app.listen(process.env.PORT || 3000, () => {
    console.log('Listening on port ' + app.address().port);
});

// Node ignores SIGTERM when it runs as PID 1 in a container, so without this
// Docker waits 10 seconds and then kills it.
for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => {
        console.log(signal + ' received, shutting down');
        io.close();
    });
}
