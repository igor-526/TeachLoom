import type { Metadata } from "next";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { AppProviders } from "./AppProviders";
import { MainScreenLayout } from "./MainScreenLayout";
import "./globals.css";

export const metadata: Metadata = {
  title: "TeachLoom",
  description: "TeachLoom — рабочее пространство преподавателя",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>
        <AntdRegistry>
          <AppProviders>
            <MainScreenLayout>{children}</MainScreenLayout>
          </AppProviders>
        </AntdRegistry>
      </body>
    </html>
  );
}
