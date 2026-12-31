"use client";

// Token URL parçasında (#token=) gelir ve yalnız tarayıcıda okunur; bileşen sunucuda çizilmez,
// ilk çizim token'ı doğrudan görür (hidrasyon uyuşmazlığı olmaz).
import dynamic from "next/dynamic";
import { Loading } from "@/components/ui/Mark";

const View = dynamic(() => import("./VerifyEmailView"), { ssr: false, loading: () => <Loading /> });

export default function VerifyEmail() {
  return <View />;
}
