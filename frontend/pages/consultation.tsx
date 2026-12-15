// pages/consultation.tsx — managed in Admin → Website CMS → Consultation.
// The booking flow lives in components/cms/blocks/consultation.tsx; price,
// free days and available times stay in Consultation settings.
import type { GetStaticProps } from "next";
import Head from "next/head";
import AppLayout from "@/components/layouts/AppLayout";
import SectionRenderer from "@/components/cms/SectionRenderer";
import CmsHead from "@/components/cms/CmsHead";
import { getCmsPageProps, type CmsPageProps } from "@/lib/cms/server";

export const getStaticProps: GetStaticProps<CmsPageProps> = () => getCmsPageProps("consultation");

export default function ConsultationPage({ cmsPage }: CmsPageProps) {
  return (
    <>
      <CmsHead page={cmsPage} />
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Syne:wght@400;600;700;800&display=swap" rel="stylesheet" />
      </Head>
      <AppLayout>
        <div style={{ background: "var(--page-bg)" }}>
          <SectionRenderer sections={cmsPage.sections} />
        </div>
      </AppLayout>
    </>
  );
}
