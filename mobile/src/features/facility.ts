import { FACILITY_ADDRESS } from './openDirections';

export const FACILITY_NAME = 'CarRental Mỹ Hào';
export const OPEN_HOURS = '07:00 – 21:00';
export const CONTACT_EMAIL = 'lienhe@carrental-myhao.example';
/** Bỏ tên tỉnh ở cuối để vừa một, hai dòng */
export const SHORT_ADDRESS = FACILITY_ADDRESS.replace(/, Hưng Yên$/, '');

/** Ảnh minh hoạ của trang chủ, cùng bộ ảnh Unsplash với web */
const photo = (id: string, width: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=80`;
export const HOME_PHOTOS = {
  hero: photo('1541899481282-d53bffe3c35d', 1200), visit: photo('1621007947382-bb3c3994e3fb', 1000),
  prices: photo('1449965408869-eaa3f722e40d', 900), story: photo('1607860108855-64acf2078ed9', 1000),
};
