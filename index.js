const { createServer } = require('./server');

const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim()).filter(Boolean);
const { app } = createServer({ corsOrigins });

app.listen(process.env.PORT || 3000, () => {
    console.log('Listening on port ' + app.address().port);
});
