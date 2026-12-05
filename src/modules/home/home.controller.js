export class HomeController {
  /** @type {import('express').RequestHandler} */
  static index(_req, res) {
    res.render('home', { title: 'AppCenar' });
  }
}
