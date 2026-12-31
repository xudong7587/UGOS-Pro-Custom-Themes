// Keep the installer-specific origin, default theme and optional integration
// in the local bundle. The common, signed application never supplies these.
import * as host from './provider.js';
import {mount} from './main.js';
import {launch} from './updater.js';

if(window===window.top && host.accepts() && /^\/desktop(?:\/|$)/.test(location.pathname)
  && !document.getElementById('sunny-ugos-icons')) {
  launch(mount,host);
}
