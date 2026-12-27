// Globals that Sails injects at runtime. Keep in step with sailsGlobals in eslint.config.js.
// `any` is deliberate: tighter model and helper types are a separate piece of work (#1401).
declare global {
  var _: any;
  var sails: any;
  var userService: any;
  // Waterline models
  var Card: any;
  var EmailSend: any;
  var Game: any;
  var GameStateRow: any;
  var Identity: any;
  var Match: any;
  var PendingAuthChange: any;
  var Season: any;
  var User: any;
  var UserSpectatingGame: any;
}

export {};
