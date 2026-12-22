import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type?: string;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: string[];
  price?: number;
  prep_minutes?: number;
  rating?: number;
}

export async function GET(request: Request) {
  try {
    const filePath = path.join(process.cwd(), '..', 'data', 'dishes.json');
    const fileContents = fs.readFileSync(filePath, 'utf8');
    let dishes: Dish[] = JSON.parse(fileContents);

    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurant_id');
    const vegType = searchParams.get('veg_type');

    if (restaurantId) {
      dishes = dishes.filter((d) => d.restaurant_id === restaurantId);
    }

    if (vegType) {
      dishes = dishes.filter(
        (d) => d.veg_type?.toLowerCase() === vegType.toLowerCase()
      );
    }

    return NextResponse.json({
      count: dishes.length,
      dishes,
    });
  } catch (error) {
    console.error('Error loading dishes:', error);
    return NextResponse.json(
      { error: 'Failed to load dishes data' },
      { status: 500 }
    );
  }
}