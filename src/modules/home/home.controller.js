export class HomeController {
  /**
   * @param {import('express').Request} _req
   * @param {import('express').Response} res
   * @returns {void}
   */
  static index(_req, res) {
    res.render('home', { title: 'AppCenar' });
  }
}
