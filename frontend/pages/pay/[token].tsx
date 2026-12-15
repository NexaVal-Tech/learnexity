// pages/pay/[token].tsx — "pay without logging in".
//
// Opened from the private link in payment emails. The token is signed by
// the API, names one student + one course and expires after 14 days; the
// page reuses the normal payment page in guest mode.
import Head from "next/head";
import { useRouter } from "next/router";
import PaymentPageView from "@/components/payment/PaymentPageView";

export default function GuestPayPage() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  return (
    <>
      <Head>
        <title>Complete your payment | Learnexity</title>
        {/* Keep the private token out of other sites' logs and search engines. */}
        <meta name="referrer" content="no-referrer" />
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      {router.isReady && token ? <PaymentPageView key={token} guestToken={token} /> : null}
    </>
  );
}
