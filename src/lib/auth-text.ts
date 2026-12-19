import type { SiteLang } from "./site-lang";

/** Chữ của trang đăng nhập / đăng ký theo ngôn ngữ (bản tiếng Anh: /en/login, /en/signup) */
export const AUTH_TEXT = {
  vi: {
    loginTitle: "Chào mừng trở lại",
    loginLead: "Đăng nhập để tiếp tục chăm chút tấm thiệp của hai bạn.",
    signupTitle: "Tạo tài khoản",
    signupLead: "Miễn phí, không cần thẻ. Gửi thiệp đầu tiên chỉ sau vài phút.",
    name: "Họ tên",
    password: "Mật khẩu",
    noAccount: "Chưa có tài khoản?",
    signupFree: "Đăng ký miễn phí",
    haveAccount: "Đã có tài khoản?",
    agree: "Khi tiếp tục, bạn đồng ý với",
    continueWith: (p: string) => `Tiếp tục với ${p}`,
    signupWith: (p: string) => `Đăng ký bằng ${p}`,
    orEmail: "hoặc dùng email",
    // Phần ảnh bên trái
    rsvp: "Lan Anh sẽ tham dự",
    rsvpMeta: "+2 người đi cùng · vừa xong",
    wishes: "128 lời chúc",
    quote1: "Ngày vui của hai bạn",
    quote2: "bắt đầu từ một tấm thiệp thật đẹp.",
    stats: ["mẫu thiệp", "để bắt đầu", "là xong"],
    free: "0đ",
    minutes: "5 phút",
    // Quên / đặt lại mật khẩu
    forgot: "Quên mật khẩu?",
    forgotTitle: "Quên mật khẩu",
    forgotLead: "Nhập email bạn đã đăng ký, chúng tôi sẽ gửi link để đặt mật khẩu mới.",
    sendLink: "Gửi link đặt lại",
    backToLogin: "Quay lại đăng nhập",
    resetTitle: "Đặt mật khẩu mới",
    resetLead: "Xong là bạn được đăng nhập luôn, các thiết bị khác sẽ phải đăng nhập lại.",
    newPassword: "Mật khẩu mới",
    newPasswordHint: "Tối thiểu 8 ký tự",
    confirmPassword: "Nhập lại mật khẩu mới",
    savePassword: "Lưu mật khẩu và đăng nhập",
    invalidTitle: "Link đã hết hạn",
    invalidLead: "Link đặt lại mật khẩu chỉ dùng được một lần và hết hạn sau 30 phút. Bạn yêu cầu link mới nhé.",
    requestNew: "Gửi link mới",
  },
  en: {
    loginTitle: "Welcome back",
    loginLead: "Log in to keep working on your invitation.",
    signupTitle: "Create your account",
    signupLead: "Free, no card needed. Send your first invitation in minutes.",
    name: "Full name",
    password: "Password",
    noAccount: "No account yet?",
    signupFree: "Sign up for free",
    haveAccount: "Already have an account?",
    agree: "By continuing, you agree to our",
    continueWith: (p: string) => `Continue with ${p}`,
    signupWith: (p: string) => `Sign up with ${p}`,
    orEmail: "or use your email",
    rsvp: "Lan Anh is attending",
    rsvpMeta: "+2 guests · just now",
    wishes: "128 wishes",
    quote1: "Your big day",
    quote2: "begins with a beautiful invitation.",
    stats: ["templates", "to start", "and you're done"],
    free: "Free",
    minutes: "5 min",
    forgot: "Forgot password?",
    forgotTitle: "Forgot your password",
    forgotLead: "Enter the email you signed up with and we'll send you a link to choose a new password.",
    sendLink: "Send reset link",
    backToLogin: "Back to log in",
    resetTitle: "Choose a new password",
    resetLead: "You'll be logged in right after; other devices will need to log in again.",
    newPassword: "New password",
    newPasswordHint: "At least 8 characters",
    confirmPassword: "Repeat the new password",
    savePassword: "Save password and log in",
    invalidTitle: "This link has expired",
    invalidLead: "Reset links work once and expire after 30 minutes. Please request a new one.",
    requestNew: "Send a new link",
  },
} satisfies Record<SiteLang, Record<string, unknown>>;

/** Thông báo cho mã ?loi= của đăng nhập Google/Facebook */
export const OAUTH_ERRORS: Record<SiteLang, Record<string, string>> = {
  vi: {
    "chua-bat": "Đăng nhập bằng Google/Facebook chưa được bật. Bạn dùng email và mật khẩu nhé.",
    huy: "Bạn đã hủy đăng nhập. Thử lại hoặc dùng email nhé.",
    "het-han": "Phiên đăng nhập đã hết hạn. Vui lòng bấm lại nút đăng nhập.",
    loi: "Chưa kết nối được tài khoản. Vui lòng thử lại sau ít phút.",
    khoa: "Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ.",
    admin: "Tài khoản quản trị chỉ đăng nhập bằng mật khẩu tại trang quản trị.",
    nhieu: "Bạn thao tác quá nhiều, vui lòng thử lại sau.",
  },
  en: {
    "chua-bat": "Google/Facebook login is not enabled yet. Please use your email and password.",
    huy: "You cancelled the login. Try again or use your email.",
    "het-han": "The login session expired. Please press the login button again.",
    loi: "We couldn't connect your account. Please try again in a few minutes.",
    khoa: "This account has been locked. Please contact support.",
    admin: "Admin accounts log in with a password on the admin page only.",
    nhieu: "Too many attempts, please try again later.",
  },
};

/** Lỗi đăng nhập / đăng ký (server action) bằng tiếng Anh: dịch theo câu tiếng Việt gốc */
const ERRORS_EN: Record<string, string> = {
  "Vui lòng nhập họ tên": "Please enter your name",
  "họ tên quá dài": "Name is too long",
  "Email không hợp lệ": "Please enter a valid email",
  "Mật khẩu tối thiểu 8 ký tự": "Password must be at least 8 characters",
  "Vui lòng nhập mật khẩu": "Please enter your password",
  "Email này đã được đăng ký": "This email is already registered",
  "Bạn thao tác quá nhiều, vui lòng thử lại sau.": "Too many attempts, please try again later.",
  "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.": "Too many failed attempts. Please try again in 15 minutes.",
  "Email hoặc mật khẩu không đúng": "Incorrect email or password",
  "Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ.": "This account has been locked. Please contact support.",
  "Hai mật khẩu không khớp": "The two passwords do not match",
  "Chức năng quên mật khẩu chưa được bật. Vui lòng liên hệ hỗ trợ.": "Password reset is not available yet. Please contact support.",
  "Nếu email này đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu trong vài phút. Nhớ xem cả mục Spam / Quảng cáo.":
    "If this email is registered, a reset link is on its way and should arrive within a few minutes. Check your Spam folder too.",
  "Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu link mới.": "This reset link is invalid or has expired. Please request a new one.",
};

export const authMessageIn = (lang: SiteLang, msg: string) => (lang === "en" ? (ERRORS_EN[msg] ?? msg) : msg);

/** Đổi mọi câu lỗi trong FormState sang ngôn ngữ của form (input ẩn `lang`) */
export function authStateIn<T extends { message?: string; errors?: Record<string, string[] | undefined> }>(lang: SiteLang, state: T): T {
  if (lang === "vi") return state;
  return {
    ...state,
    message: state.message && authMessageIn(lang, state.message),
    errors: state.errors && Object.fromEntries(Object.entries(state.errors).map(([k, v]) => [k, v?.map((m) => authMessageIn(lang, m))])),
  };
}

export const formSiteLang = (fd: FormData): SiteLang => (fd.get("lang") === "en" ? "en" : "vi");
