/** Ô bẫy chống bot (src/lib/guest-guard.ts): người thật không thấy, không tab tới, trình duyệt không tự điền */
export function HoneyPot() {
  return (
    <div aria-hidden="true" className="sr-only">
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
