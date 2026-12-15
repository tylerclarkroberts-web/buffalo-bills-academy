// Google refuses to sign anyone in from inside another app's embedded web view (error 403 disallowed_useragent).
// On iPhone those views are WKWebViews, which leave "Safari/" out of the user agent; Safari itself and the in-app
// Safari sheet that Messages and Mail open both keep it. Android's embedded views say "; wv)".
export function inAppBrowser(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '') {
  if (/FBAN|FBAV|FB_IAB|Instagram|Snapchat|MicroMessenger|Line\/|Twitter|LinkedInApp|; wv\)/i.test(ua)) return true;
  return /\b(iPhone|iPad|iPod)\b/.test(ua) && !/Safari\//.test(ua);
}
