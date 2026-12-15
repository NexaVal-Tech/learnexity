// pages/user/payment/[enrollmentId].tsx — logged-in payment page.
// The page itself lives in components/payment/PaymentPageView.tsx so the
// private emailed pay link (/pay/<token>) can reuse it without a login.
export { default } from '@/components/payment/PaymentPageView';
