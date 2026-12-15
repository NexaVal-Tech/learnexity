<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Course extends Model
{
    use HasFactory;

    protected $fillable = [
        'course_group_id',
        'fee_category',
        'course_id',
        'title',
        'project',
        'description',
        'hero_image',
        'secondary_image',
        'duration',
        'level',
        'price',
        'is_freemium',
        'is_free',
        'is_premium',
        'is_active',
        // Learning tracks
        'offers_one_on_one',
        'offers_group_mentorship',
        'offers_self_paced',
        'offers_intermediate',
        'one_on_one_price',
        'group_mentorship_price',
        'self_paced_price',
        // Currency-based base prices
        'price_usd',
        'price_ngn',

        // Track pricing (USD)
        'one_on_one_price_usd',
        'group_mentorship_price_usd',
        'self_paced_price_usd',
        'intermediate_price_usd',

        // Track pricing (NGN)
        'one_on_one_price_ngn',
        'group_mentorship_price_ngn',
        'self_paced_price_ngn',
        'intermediate_price_ngn',

        // One-time payment discounts
        'onetime_discount_usd',
        'onetime_discount_ngn',

        // Per-course instructors + optional struck-through "was" prices
        'course_instructors',
        'compare_prices',
        'page_layout',
        'page_copy',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'is_freemium' => 'boolean',
        'is_free' => 'boolean',
        'is_premium' => 'boolean',
        'offers_one_on_one' => 'boolean',
        'offers_group_mentorship' => 'boolean',
        'offers_self_paced' => 'boolean',
        'offers_intermediate' => 'boolean',
        'one_on_one_price' => 'decimal:2',
        'group_mentorship_price' => 'decimal:2',
        'self_paced_price' => 'decimal:2',
        'price_usd' => 'decimal:2',
        'price_ngn' => 'decimal:2',

        'one_on_one_price_usd' => 'decimal:2',
        'group_mentorship_price_usd' => 'decimal:2',
        'self_paced_price_usd' => 'decimal:2',
        'intermediate_price_usd' => 'decimal:2',

        'one_on_one_price_ngn' => 'decimal:2',
        'group_mentorship_price_ngn' => 'decimal:2',
        'self_paced_price_ngn' => 'decimal:2',
        'intermediate_price_ngn' => 'decimal:2',

        'onetime_discount_usd' => 'decimal:2',
        'onetime_discount_ngn' => 'decimal:2',

        'course_instructors' => 'array',
        'compare_prices' => 'array',
        'page_layout'    => 'array',
        'page_copy'      => 'array',
    ];

    // Append learning tracks info to JSON responses
    protected $appends = ['available_tracks', 'track_pricing'];

    /**
     * Instructors, with any picked from "Meet Our Team" filled from the
     * current team page (see App\Services\TeamDirectory). Saving still uses
     * the 'array' cast.
     */
    public function getCourseInstructorsAttribute($value): array
    {
        $list = is_string($value) ? json_decode($value, true) : $value;
        if (!is_array($list)) return [];
        try {
            return \App\Services\TeamDirectory::resolveInstructors($list);
        } catch (\Throwable $e) {
            return $list;
        }
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(CourseEnrollment::class, 'course_id', 'course_id');
    }

    public function courseGroup(): BelongsTo
    {
        return $this->belongsTo(CourseGroup::class);
    }

    // NOTE: these six detail tables key on the string `course_id` slug column
    // (not the numeric `id` PK) since migration 2026_02_14_153847 switched
    // their foreign keys to reference courses.course_id — explicit local key
    // required below, or Eloquent defaults to the wrong `id` column and every
    // one of these relations silently returns nothing / writes orphaned rows.
    public function tools(): HasMany
    {
        return $this->hasMany(CourseTool::class, 'course_id', 'course_id')->orderBy('order');
    }

    public function learnings(): HasMany
    {
        return $this->hasMany(CourseLearning::class, 'course_id', 'course_id')->orderBy('order');
    }

    public function benefits(): HasMany
    {
        return $this->hasMany(CourseBenefit::class, 'course_id', 'course_id')->orderBy('order');
    }

    public function careerPaths(): HasMany
    {
        return $this->hasMany(CourseCareerPath::class, 'course_id', 'course_id')->orderBy('order');
    }

    public function industries(): HasMany
    {
        return $this->hasMany(CourseIndustry::class, 'course_id', 'course_id')->orderBy('order');
    }

    public function salary(): HasOne
    {
        return $this->hasOne(CourseSalary::class, 'course_id', 'course_id');
    }

    /**
     * Get available learning tracks
     */
    public function getAvailableTracksAttribute(): array
    {
        $tracks = [];
        
        if ($this->offers_one_on_one) {
            $tracks[] = 'one_on_one';
        }
        if ($this->offers_group_mentorship) {
            $tracks[] = 'group_mentorship';
        }
        if ($this->offers_self_paced) {
            $tracks[] = 'self_paced';
        }
        if ($this->offers_intermediate) {
            $tracks[] = 'intermediate';
        }

        // If no tracks are configured, default to self-paced
        if (empty($tracks)) {
            $tracks[] = 'self_paced';
        }

        return $tracks;
    }

    /**
     * Get pricing for each track
     */
    public function getTrackPricingAttribute(): array
    {
        return [
            'one_on_one' => $this->one_on_one_price ?? $this->price,
            'group_mentorship' => $this->group_mentorship_price ?? ($this->price * 0.7),
            'self_paced' => $this->self_paced_price ?? ($this->price * 0.5),
            'intermediate' => $this->intermediate_price_usd ?? ($this->price * 0.6),
        ];
    }

    /**
     * Get price for a specific learning track
     */
    public function getPriceForTrack(string $track): float
    {
        switch ($track) {
            case 'one_on_one':
                return (float) ($this->one_on_one_price ?? $this->price);
            case 'group_mentorship':
                return (float) ($this->group_mentorship_price ?? ($this->price * 0.7));
            case 'self_paced':
                return (float) ($this->self_paced_price ?? ($this->price * 0.5));
            case 'intermediate':
                return (float) ($this->intermediate_price_usd ?? ($this->price * 0.6));
            default:
                return (float) $this->price;
        }
    }

    public function getTrackPriceByCurrency(string $track, string $currency = 'USD'): float
    {
        $trackPriceField = match($track) {
            'one_on_one' => $currency === 'NGN' ? 'one_on_one_price_ngn' : 'one_on_one_price_usd',
            'group_mentorship' => $currency === 'NGN' ? 'group_mentorship_price_ngn' : 'group_mentorship_price_usd',
            'self_paced' => $currency === 'NGN' ? 'self_paced_price_ngn' : 'self_paced_price_usd',
            'intermediate' => $currency === 'NGN' ? 'intermediate_price_ngn' : 'intermediate_price_usd',
            default => $currency === 'NGN' ? 'price_ngn' : 'price_usd',
        };

        // Get track-specific price first, fallback to base price
        $price = $this->$trackPriceField ?? ($currency === 'NGN' ? $this->price_ngn : $this->price_usd) ?? $this->price;

        return (float) $price;
    }

    /**
     * Get one-time discounted price by currency
     */
    public function getOneTimeDiscountByCurrency(string $currency = 'USD'): float
    {
        $discountField = $currency === 'NGN' ? 'onetime_discount_ngn' : 'onetime_discount_usd';
        return (float) ($this->$discountField ?? 0);
    }

    /**
     * Get full URL for hero image
     */
    public function getHeroImageUrlAttribute(): ?string
    {
        if (!$this->hero_image) {
            return null;
        }

        if (filter_var($this->hero_image, FILTER_VALIDATE_URL)) {
            return $this->hero_image;
        }

        return url('/storage/' . ltrim($this->hero_image, '/'));
    }

    /**
     * Get full URL for secondary image
     */
    public function getSecondaryImageUrlAttribute(): ?string
    {
        if (!$this->secondary_image) {
            return null;
        }

        if (filter_var($this->secondary_image, FILTER_VALIDATE_URL)) {
            return $this->secondary_image;
        }

        return url('/storage/' . ltrim($this->secondary_image, '/'));
    }
}