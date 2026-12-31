// The installed bundle and updated module use the same host interface.
export let accepts,effective,remember,catalog,controls,messages,builtins,digest;
export function initialize(host) {
  ({accepts,effective,remember,catalog,controls,messages,builtins,digest}=host);
}
