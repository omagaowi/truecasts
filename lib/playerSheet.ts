import { createRef } from "react";
import type BottomSheet from "@gorhom/bottom-sheet";

export const playerSheetRef = createRef<BottomSheet>();

export const openPlayerSheet = () => playerSheetRef.current?.snapToIndex(1);

export const closePlayerSheet = () => playerSheetRef.current?.close();
