export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 非 HTTPS / 无权限时退回到 prompt
    window.prompt("复制下面的链接", text);
    return false;
  }
}
