"use client";

import dynamic from "next/dynamic";

const HomeAppNoSsr = dynamic(() => import("./home").then((module) => module.HomeApp), {
  ssr: false,
});

export function HomeEntry() {
  return <HomeAppNoSsr />;
}
