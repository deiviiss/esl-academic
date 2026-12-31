import { redirect } from "next/navigation"
import { getUserSessionServer } from "@/actions/auth/getUserSessionServer"
import Footer from "@/components/landing/Footer"
import Header from "@/components/landing/Header"

export default async function HomeLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  const userSession = await getUserSessionServer()

  if (userSession) {
    redirect(userSession.role === "admin" ? "/platform/admin" : "/platform/academy/newsletters")
  }

  return (
    <>
      <Header />
      {children}
      <Footer />
    </>
  )
}
