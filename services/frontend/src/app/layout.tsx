import type { Metadata } from "next";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { AppProviders } from "./AppProviders";
import { MainScreenLayout } from "./MainScreenLayout";
import { AuthProvider } from "@/features/auth/hooks/useAuth";
import { AuthGate } from "@/features/auth/ui/AuthGate";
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
            <AuthProvider>
              <AuthGate Layout={MainScreenLayout}>{children}</AuthGate>
            </AuthProvider>
          </AppProviders>
        </AntdRegistry>
      </body>
    </html>
  );
}
