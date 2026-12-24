import { ContractsWorkspace } from "@/components/ContractsWorkspace";

type PageProps = { params: Promise<{ id: string }> };

export default async function ContractPage({ params }: PageProps) {
  const { id } = await params;
  return <ContractsWorkspace selectedId={id} />;
}
