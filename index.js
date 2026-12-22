const { createServer } = require('./server');

const { app } = createServer();

app.listen(process.env.PORT || 3000, () => {
    console.log('Listening on port ' + app.address().port);
});
