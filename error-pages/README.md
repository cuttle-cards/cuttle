# Error page

`unavailable.html` is what players should see when the whole site is down. It has no external files, so it can be hosted anywhere that serves static pages.

## Setting it up on Heroku

1. Host `unavailable.html` at a public HTTPS URL **outside the app**, since the app may not be running when it is needed.
2. Point Heroku at it:

```bash
heroku config:set ERROR_PAGE_URL=<url> MAINTENANCE_PAGE_URL=<url> --app <app-name>
```

Heroku shows the page in an iframe, so any link added to it needs `target="_blank"`. See [Heroku's error page docs](https://devcenter.heroku.com/articles/error-pages).

## Previewing

Open `unavailable.html` in a browser.
