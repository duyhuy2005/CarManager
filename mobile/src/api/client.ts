import axios, { isAxiosError, type AxiosRequestConfig } from 'axios';
import { apiBaseUrl } from './baseUrl';
import { getToken } from './session';

/** Lỗi đã đổi sang câu tiếng Việt để hiện thẳng cho người dùng */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

let onSessionExpired: (() => void) | null = null;
export const setSessionExpiredHandler = (handler: (() => void) | null) => { onSessionExpired = handler; };

const http = axios.create({ timeout: 20_000 });

http.interceptors.request.use((config) => {
  config.baseURL = apiBaseUrl();
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const FALLBACK: Record<number, string> = {
  401: 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.',
  403: 'Tài khoản của bạn không có quyền làm việc này.',
  404: 'Không tìm thấy dữ liệu.',
  409: 'Dữ liệu vừa được người khác cập nhật. Tải lại rồi thử lại.',
  413: 'Tệp quá lớn. Chọn ảnh dưới 10 MB.',
  429: 'Bạn thao tác quá nhiều lần. Thử lại sau 1 phút.',
};

function toApiError(error: unknown): ApiError {
  if (!isAxiosError(error)) return new ApiError('Có lỗi xảy ra. Thử lại sau.', 0);
  if (!error.response) {
    return new ApiError(error.code === 'ECONNABORTED'
      ? 'Máy chủ phản hồi quá lâu. Thử lại sau ít giây.'
      : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 0);
  }
  const { status, data } = error.response;
  const message = typeof data?.message === 'string' && data.message ? data.message : FALLBACK[status];
  return new ApiError(message ?? 'Máy chủ gặp sự cố. Thử lại sau ít phút.', status);
}

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const sentToken = getToken();
  try {
    return (await http.request<T>(config)).data;
  } catch (e) {
    const error = toApiError(e);
    // Chỉ kết thúc phiên khi token vừa gửi vẫn là token hiện tại (đổi mật khẩu cấp token mới giữa chừng)
    if (error.status === 401 && sentToken && sentToken === getToken()) onSessionExpired?.();
    throw error;
  }
}

export const api = {
  get: <T>(url: string, params?: object) => request<T>({ method: 'GET', url, params }),
  post: <T = Ack>(url: string, data: object = {}) => request<T>({ method: 'POST', url, data }),
  put: <T = Ack>(url: string, data: object = {}) => request<T>({ method: 'PUT', url, data }),
  delete: <T = Ack>(url: string) => request<T>({ method: 'DELETE', url }),
  upload: <T>(url: string, form: FormData) =>
    request<T>({ method: 'POST', url, data: form, timeout: 90_000, headers: { 'Content-Type': 'multipart/form-data' } }),
};

export interface Ack {
  success: boolean;
  message: string;
}

export const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Có lỗi xảy ra. Thử lại sau.');
