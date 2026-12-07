import type { Metadata } from "next";
import { sectionHref, siteConfig } from "@/data/site";
import type { PublicArticle } from "@/lib/articles";
import { fitSearchText, fitSearchTitle, SEO_DESCRIPTION_MAX } from "@/lib/seo-rules";
import { sectionMeta, type SectionSlug } from "@/lib/sections";
import { absoluteUrl, organizationSameAs, siteUrl } from "@/lib/site-url";

export function organizationNode() {
  const url = siteUrl();
  const sameAs = organizationSameAs();
  return {
    "@type": "NewsMediaOrganization",
    "@id": `${url}/#organization`,
    name: siteConfig.name,
    url,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/images/logo-marca.png"),
      width: 1168,
      height: 550,
    },
    email: siteConfig.email,
    foundingDate: siteConfig.founded,
    address: {
      "@type": "PostalAddress",
      addressLocality: siteConfig.city,
      addressCountry: "BR",
    },
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

/** Quadrado preto com a pena branca. O WhatsApp corta o cartão largo no meio. */
export const shareImage = {
  url: "/images/og.jpg",
  width: 1200,
  height: 1200,
  alt: siteConfig.name,
  type: "image/jpeg" as const,
};

export function websiteNode() {
  const url = siteUrl();
  return {
    "@type": "WebSite",
    "@id": `${url}/#website`,
    url,
    name: siteConfig.name,
    description: siteConfig.description,
    inLanguage: "pt-BR",
    publisher: { "@id": `${url}/#organization` },
  };
}

export function homeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [organizationNode(), websiteNode()],
  };
}

export function pageMetadata(input: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: input.path },
    openGraph: {
      title: input.title,
      description: input.description,
      url: input.path,
      locale: "pt_BR",
      type: "website",
      siteName: siteConfig.name,
      images: [shareImage],
    },
  };
}

function searchHeadline(article: PublicArticle) {
  return fitSearchTitle(article.seoTitle.trim() || article.title);
}

function searchDescription(article: PublicArticle) {
  return fitSearchText(
    article.seoDescription.trim() || article.dek,
    SEO_DESCRIPTION_MAX
  );
}

export function articleMetadata(article: PublicArticle): Metadata {
  const path = `/artigo/${article.slug}`;
  const title = searchHeadline(article);
  const description = searchDescription(article);
  const section = sectionMeta[article.section];
  const card = {
    url: `/artigo/${article.slug}/cartao.jpg?v=${encodeURIComponent(article.updatedAt)}`,
    width: 1200,
    height: 1200,
    alt: article.title,
    type: "image/jpeg" as const,
  };

  return {
    title,
    description,
    alternates: {
      canonical: path,
      types: {
        "application/rss+xml": [
          { url: "/feed.xml", title: siteConfig.name },
          {
            url: `/secao/${article.section}/feed.xml`,
            title: section.label,
          },
        ],
      },
    },
    robots: article.noindex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        },
    openGraph: {
      type: "article",
      url: path,
      title,
      description,
      siteName: siteConfig.name,
      locale: "pt_BR",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      authors: [article.authorName],
      section: section.label,
      images: [card],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [card.url],
    },
  };
}

export function articleJsonLd(article: PublicArticle) {
  const url = siteUrl();
  const pageUrl = absoluteUrl(`/artigo/${article.slug}`);
  const section = sectionMeta[article.section];

  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: url },
          {
            "@type": "ListItem",
            position: 2,
            name: section.label,
            item: absoluteUrl(sectionHref(article.section)),
          },
          { "@type": "ListItem", position: 3, name: article.title, item: pageUrl },
        ],
      },
      {
        "@type": "NewsArticle",
        headline: article.title,
        description: article.seoDescription.trim() || article.dek,
        ...(article.image ? { image: [absoluteUrl(article.image)] } : {}),
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: "pt-BR",
        isAccessibleForFree: true,
        articleSection: section.label,
        ...(article.isOpinion ? { genre: "Opinião" } : {}),
        mainEntityOfPage: pageUrl,
        author: {
          "@type": "Person",
          name: article.authorName,
          url: absoluteUrl(`/colunistas/${article.authorSlug}`),
        },
        publisher: { "@id": `${url}/#organization` },
      },
    ],
  };
}

export function sectionJsonLd(section: SectionSlug) {
  const meta = sectionMeta[section];
  const url = siteUrl();
  const pageUrl = absoluteUrl(sectionHref(section));
  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(),
      websiteNode(),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: url },
          { "@type": "ListItem", position: 2, name: meta.label, item: pageUrl },
        ],
      },
      {
        "@type": "CollectionPage",
        name: meta.label,
        description: meta.description,
        url: pageUrl,
        inLanguage: "pt-BR",
        isPartOf: { "@id": `${url}/#website` },
      },
    ],
  };
}

export function columnistJsonLd(columnist: {
  slug: string;
  name: string;
  role: string;
  bio: string;
}) {
  const url = siteUrl();
  const pageUrl = absoluteUrl(`/colunistas/${columnist.slug}`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: url },
          {
            "@type": "ListItem",
            position: 2,
            name: "Colunistas",
            item: absoluteUrl("/colunistas"),
          },
          { "@type": "ListItem", position: 3, name: columnist.name, item: pageUrl },
        ],
      },
      {
        "@type": "ProfilePage",
        url: pageUrl,
        inLanguage: "pt-BR",
        mainEntity: {
          "@type": "Person",
          name: columnist.name,
          description: columnist.bio,
          jobTitle: columnist.role,
          url: pageUrl,
          worksFor: { "@id": `${url}/#organization` },
        },
      },
    ],
  };
}
