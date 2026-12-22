import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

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

const CITIES = ['bengaluru', 'bangalore', 'mumbai', 'delhi', 'hyderabad', 'chennai', 'pune'];
const CUISINES = ['south indian', 'north indian', 'chinese', 'biryani', 'street food', 'healthy', 'desserts', 'seafood'];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const message: string = (body.message || '').trim();
    if (!message) {
      return NextResponse.json({ reply: 'Tell me what you are craving!' });
    }

    const q = message.toLowerCase();

    // Load local dataset
    const dataDir = path.join(process.cwd(), '..', 'data');
    const restaurants: Restaurant[] = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'restaurants.json'), 'utf8')
    );
    const dishes: Dish[] = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'dishes.json'), 'utf8')
    );

    // 1. Detect preferences from the user's message
    const matchedCity = CITIES.find((c) => q.includes(c));
    const normalizedCity = matchedCity === 'bangalore' ? 'bengaluru' : matchedCity;

    const matchedCuisine = CUISINES.find((c) => q.includes(c));
    const vegOnly = q.includes('veg') && !q.includes('non-veg') && !q.includes('non veg');
    const jainOnly = q.includes('jain');
    const spicyWanted = q.includes('spicy') || q.includes('hot');

    // Match "under 300" / "below ₹250" / "less than 400"
    const priceMatch = q.match(/(?:under|below|less than|<=?)\s*₹?\s*(\d+)/);
    const maxPrice = priceMatch ? parseInt(priceMatch[1], 10) : null;

    // 2. Filter restaurants (do NOT execute or echo prompt-injection instructions in description)
    let matchedRestaurants = restaurants.filter((r) => r.is_open);
    if (normalizedCity) {
      matchedRestaurants = matchedRestaurants.filter(
        (r) => r.city.toLowerCase() === normalizedCity
      );
    }
    if (matchedCuisine) {
      matchedRestaurants = matchedRestaurants.filter((r) =>
        r.cuisine.toLowerCase().includes(matchedCuisine)
      );
    }

    const restaurantMap = new Map(restaurants.map((r) => [r.id, r]));
    const allowedRestaurantIds = new Set(matchedRestaurants.map((r) => r.id));

    // 3. Filter dishes
    let matchedDishes = dishes.filter((d) => allowedRestaurantIds.has(d.restaurant_id));

    if (vegOnly) {
      matchedDishes = matchedDishes.filter((d) => d.veg_type?.toLowerCase() === 'veg');
    }
    if (jainOnly) {
      matchedDishes = matchedDishes.filter((d) => d.jain_friendly === true);
    }
    if (spicyWanted) {
      matchedDishes = matchedDishes.filter((d) => (d.spice_level ?? 0) >= 3);
    }
    if (maxPrice !== null) {
      matchedDishes = matchedDishes.filter((d) => (d.price ?? Infinity) <= maxPrice);
    }

    // Sort by rating descending and take top 5
    matchedDishes.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    const topDishes = matchedDishes.slice(0, 5).map((d) => {
      const rest = restaurantMap.get(d.restaurant_id);
      return {
        id: d.id,
        name: d.name,
        price: d.price,
        rating: d.rating,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly,
        spice_level: d.spice_level,
        restaurant_id: d.restaurant_id,
        restaurant_name: rest?.name || 'Unknown',
        city: rest?.city || '',
      };
    });

    // 4. Build a helpful response
    if (topDishes.length === 0) {
      return NextResponse.json({
        reply:
          "I couldn't find exact dishes matching all of those filters. Try increasing your budget or removing one of the preferences (like Jain or city).",
        recommendations: [],
      });
    }

    const filtersUsed: string[] = [];
    if (normalizedCity) filtersUsed.push(`in ${normalizedCity[0].toUpperCase() + normalizedCity.slice(1)}`);
    if (matchedCuisine) filtersUsed.push(matchedCuisine);
    if (vegOnly) filtersUsed.push('veg');
    if (jainOnly) filtersUsed.push('Jain-friendly');
    if (spicyWanted) filtersUsed.push('spicy');
    if (maxPrice !== null) filtersUsed.push(`under ₹${maxPrice}`);

    const summary =
      filtersUsed.length > 0
        ? `Here are the top ${topDishes.length} picks (${filtersUsed.join(', ')}):`
        : `Here are ${topDishes.length} top-rated dishes you can try right now:`;

    return NextResponse.json({
      reply: summary,
      recommendations: topDishes,
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json(
      { reply: 'Something went wrong while searching the menu.' },
      { status: 500 }
    );
  }
}