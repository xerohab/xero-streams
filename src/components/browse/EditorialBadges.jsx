import React from "react";
import StatusBadge from "@/components/browse/StatusBadge";
import {getEditorialBadges} from "@/lib/catalogBadges";
export default function EditorialBadges({record}) { return <>{getEditorialBadges(record).map(label => <StatusBadge key={label} status={label}/>)}</>; }
