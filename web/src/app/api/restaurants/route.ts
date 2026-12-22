import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

export async function GET(request: Request) {
  try {
    // Point to D:\twiggy-genie\data\restaurants.json
    const filePath = path.join(process.cwd(), '..', 'data', 'restaurants.json');
    const fileContents = fs.readFileSync(filePath, 'utf8');
    let restaurants = JSON.parse(fileContents);

    // Optional filtering via URL query params (?city=Hyderabad&cuisine=Biryani)
    const { searchParams } = new URL(request.url);
    const city = searchParams.get('city');
    const cuisine = searchParams.get('cuisine');

    if (city) {
      restaurants = restaurants.filter(
        (r: { city?: string }) =>
          r.city?.toLowerCase() === city.toLowerCase()
      );
    }

    if (cuisine) {
      restaurants = restaurants.filter(
        (r: { cuisine?: string }) =>
          r.cuisine?.toLowerCase().includes(cuisine.toLowerCase())
      );
    }

    return NextResponse.json({
      count: restaurants.length,
      restaurants,
    });
  } catch (error) {
    console.error('Error loading restaurants:', error);
    return NextResponse.json(
      { error: 'Failed to load restaurants data' },
      { status: 500 }
    );
  }
}
