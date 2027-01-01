// Android app only: a WebView cannot download blobs or open print windows.
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export const isNative = Capacitor.isNativePlatform();

// Email links cannot return into the app, so they go to the website.
export const WEB_URL = "https://dwellory.vercel.app";

export async function shareFile(name, content) {
  try {
    const { uri } = await Filesystem.writeFile({ path: name, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri] });
  } catch (err) {
    if (!/cancel/i.test(err?.message)) alert("Could not share the file: " + err.message);
  }
}
